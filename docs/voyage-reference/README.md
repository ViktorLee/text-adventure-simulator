# Voyage 行为参考库

本目录保存 Voyage 的外部行为证据，供当前 TAS 文档进行事实核对。Voyage 证据不定义 TAS 产品语义；当前 TAS 权威由 `docs/tas/`、实时实现与 Owner 最新决定共同维护。

## 资料层级

| 层 | 路径 | 职责 |
| --- | --- | --- |
| 当前整理结论 | 本目录根部专题文档 | 汇总已经整理的行为事实、来源范围与 Unknown |
| 七文件研究包 | [`research-snapshots/2026-08-16/`](./research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md) | 保存 2026-08-16 的 manifest、行为参考、矩阵、Unknown、机制清单与 Alpha temporal trace |
| 当前世界包 | [`world-packages/`](./world-packages/README.md) | 每个逻辑世界只保留当前最新版 |
| 旧版世界包 | [`archived-world-packages/`](./archived-world-packages/README.md) | 保存被替换的历史导出，只承担 provenance 与差异复核 |
| 存档参考 | [`save-references/`](./save-references/README.md) | 保存只读 Voyage 存档导出，只承担 observed evidence |

研究包中的 `/mnt/data/...` 与 `file_id` 是研究执行时的历史 locator。应以 manifest 中的 source title、日期、hash、source type 与 availability 追溯；它们不表示对应 raw file 已提交到仓库。

## Evidence vocabulary

七文件研究包只使用四类证据标签：

- **Observed**：直接出现在 Alpha save、trace 或 repository-local raw source 中。
- **Documented**：来自 live Wiki 或 authored/default world package 的记录。
- **Inference**：由记录证据支持、尚未端到端直接证明的综合判断。
- **Unknown**：现有材料无法建立的机制或数值。

Source type、版本范围与 Alpha/Beta provenance 保留在 manifest 和各记录的 source index 中，不另设证据标签。

## Live Wiki freshness

2026-08-16 研究包是 dated evidence snapshot。涉及当前 Wiki version、schema、field semantics、numeric rules、AI task contract、Trigger、Narrative Event、combat、skill 或 NPC mechanics 的事实，应重新查询 live Wiki/API。研究时观察到的 V35 `2.35.0` 只代表当日状态；后续文档不会静默改写版本范围明确的 Alpha evidence。

## 读取顺序

1. 先读本页与 [`EVIDENCE.md`](./EVIDENCE.md)。
2. TAS 产品语义与设计翻译回到 [`DESIGN_TRANSLATION.md`](./DESIGN_TRANSLATION.md) 及 `docs/tas/` 当前文档。
3. 需要 dated source evidence 时进入 [`research-snapshots/2026-08-16/`](./research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md)，按其 README 路由七个 canonical records。

## 当前整理的行为主题

| 主题 | 最小专题 |
| --- | --- |
| 回合、行动、NPC autonomy | [`BEHAVIOR_MODEL.md`](./BEHAVIOR_MODEL.md) + [`AI_PIPELINE_REVERSE_ENGINEERING.md`](./AI_PIPELINE_REVERSE_ENGINEERING.md) |
| 战斗、资源、结算 | [`QUEST_COMBAT_AND_SETTLEMENT.md`](./QUEST_COMBAT_AND_SETTLEMENT.md) + [`TEST_SCENARIOS.md`](./TEST_SCENARIOS.md) |
| state、memory、Trigger/Event | [`STATE_MODEL.md`](./STATE_MODEL.md) + [`BEHAVIOR_MODEL.md`](./BEHAVIOR_MODEL.md) |
| 角色、物品、成长 | [`PRODUCT_SYSTEMS.md`](./PRODUCT_SYSTEMS.md) + [`STATE_MODEL.md`](./STATE_MODEL.md) |
| 地图、移动 | [`MAP_AND_STATE.md`](./MAP_AND_STATE.md) |

## Historical TAS archaeology

2026-08-16 的两份 TAS 考古审计已归档至 [`docs/archive/`](../archive/README.md)：[`TAS_QUEST_RUNTIME_ARCHAEOLOGY_AUDIT_20260816.md`](../archive/TAS_QUEST_RUNTIME_ARCHAEOLOGY_AUDIT_20260816.md) 与 [`TAS_RUNTIME_VOYAGE_ALIGNMENT_AUDIT_20260816.md`](../archive/TAS_RUNTIME_VOYAGE_ALIGNMENT_AUDIT_20260816.md)。它们是历史 repository evidence，不是当前 TAS authority 或默认 GPT context。

三个原始输入目录中的 JSON 内容保持只读；整理只改变清晰的仓库 locator，不改写导出内容。
