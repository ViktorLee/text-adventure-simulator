# Voyage 行为参考库

本目录保存 Voyage 的外部行为证据，供 TAS 设计与故障调查使用。Voyage 不是 TAS 产品 Authority；Owner 最新决定、`docs/tas/` 与实时实现始终决定 TAS 语义。

## 三层资料

| 层 | 路径 | 职责 |
| --- | --- | --- |
| 当前整理结论 | 本目录根部专题文档 | 汇总当前可用的行为结论、证据标签与 Unknown；会随新证据收敛 |
| 定期研究快照 | [`research-snapshots/2026-08-16/`](./research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md) | 保存 2026-08-16 多来源研究、Alpha trace、机制清单、矩阵、manifest 与 Unknown |
| 原始输入 | [`source-samples/`](./source-samples/README.md) | 保存仓库实际存在的只读 Voyage 导出；只承担 provenance，不自动成为当前结论 |

研究快照中的 `/mnt/data/...` 与 `file_id` 是研究执行时的历史 locator。仓库读者应以 manifest 中的 source title、日期、hash 和 provenance 追溯；它们不表示对应 raw file 已提交到本仓库。

## 唯一 evidence vocabulary

- **Beta documented**：执行当前任务时，从 live `https://wiki.unofficial.voyage/` 或其公开 API 重新取得的 Beta 文档事实。
- **Beta default authored**：[`default-beta-world-pack-20260816.json`](./source-samples/default-beta-world-pack-20260816.json) 的作者表面证据。
- **Alpha default authored**：[`default-alpha-world-pack-20260816.json`](./source-samples/default-alpha-world-pack-20260816.json) 的作者表面证据。
- **Alpha observed**：全部已研究 Alpha saves / snapshots 的实际运行证据。
- **Custom authored**：Larion、Dominion、OverLord、DC x Marvel、DND DE、金庸群侠等世界包展示的作者能力与使用模式。
- **Inference**：多份证据支持、仍缺少完整端到端直接证明的综合判断。
- **Unknown**：现有材料无法建立的机制；保持未知，不补猜。

两份 2026-08-16 Alpha/Beta default pack 在研究中 byte-identical，仍保留不同 provenance。Custom authored 不能升级为 Engine truth。旧 L1/L2/L3/L4 标签已由上述 taxonomy 取代。

## Live Wiki freshness policy

2026-08-16 研究包是 dated evidence snapshot。涉及当前 Beta Wiki version、schema、field semantics、numeric rules、AI task contract、Trigger、Narrative Event、combat、skill 或 NPC mechanics 时，必须重新查询 live Wiki，优先读取具体 page / API：

```text
newer live Beta Wiki evidence
    > dated Beta-documented statement in 2026-08-16 snapshot
```

本轮于 2026-08-16 重新核验 live Wiki，页面仍显示 `2.35.0` 且声明与 Beta build 同步。这个版本号只表示当日观察结果。

```text
newer Beta documentation
    != retroactive Alpha behavior
```

新 Beta 文档不会静默覆盖 Alpha default authored、Alpha observed 或历史 Alpha save evidence。若 live Wiki 与快照不同，curated current-Beta 结论更新到 live truth，dated snapshot 保持日期语义并记录差异。旧 local/cached Wiki 不作为 current source。

## 读取顺序

1. 先读本页与 [`EVIDENCE.md`](./EVIDENCE.md)。
2. 再读 [`DESIGN_TRANSLATION.md`](./DESIGN_TRANSLATION.md)，确认如何把 Voyage 观察转成 TAS-native 设计。
3. 按任务选择专题；需要原始 trace、完整矩阵或 Unknown 时进入 dated snapshot。

| 任务 | 最小专题 |
| --- | --- |
| 回合、行动、NPC autonomy | [`BEHAVIOR_MODEL.md`](./BEHAVIOR_MODEL.md) + [`AI_PIPELINE_REVERSE_ENGINEERING.md`](./AI_PIPELINE_REVERSE_ENGINEERING.md) |
| 战斗、资源、结算 | [`QUEST_COMBAT_AND_SETTLEMENT.md`](./QUEST_COMBAT_AND_SETTLEMENT.md) + [`TEST_SCENARIOS.md`](./TEST_SCENARIOS.md) |
| state、memory、Trigger/Event | [`STATE_MODEL.md`](./STATE_MODEL.md) + [`BEHAVIOR_MODEL.md`](./BEHAVIOR_MODEL.md) |
| 角色、物品、成长 | [`PRODUCT_SYSTEMS.md`](./PRODUCT_SYSTEMS.md) + [`STATE_MODEL.md`](./STATE_MODEL.md) |
| 地图、移动 | [`MAP_AND_STATE.md`](./MAP_AND_STATE.md)；其中 2026-07 Alpha 样本结论保持历史范围 |

## 当前最强行为结论

```text
actor intent / proposal
→ mechanical resolution
→ narrative rendering
→ durable persistence
```

- current default authored：Combat Results 由 mechanics 提供，Narrator 负责表现，不决定 hit/miss/damage/status。
- Alpha observed：NPC 可在玩家说话、`Continue` 或普通行动时独立产生 consequential combat；同一 Turn 可处理多个 actor。
- Alpha observed：一个 Player input 可以分解成多个 structured actions；失败甚至 `impossible` 仍可产生 cost 与 state consequence。
- Beta documented：含 `action` / `action-text` 的 Trigger 在 Planning phase 执行，其余在 Story 后的 State phase 执行。
- Beta documented + Alpha observed：Narrative Event 是跨 Turn 的 active progression state，完成后可触发 structured effects。
- Unknown：private backend、exact Alpha `baseDamage`、完整并发冲突优先级、隐藏 call/retry orchestration、完整 memory retention、Alpha/Beta 数值等价、动态 NPC dedupe 与完整 Alpha death/revival edge cases。

## 使用规则

1. 先标明 evidence label 与 Alpha/Beta/version 范围，再抽取责任边界和玩家体验。
2. recurring TAS bug 可用 Voyage evidence 检查上游职责与结果 payload；优先修正 Authority boundary，避免累积重复 guard。
3. Voyage 数值、package ceremony 和 feature list 不自动进入 TAS rule、schema 或 roadmap。
4. 新证据替换 stale current claim；历史事实只在仍有追溯价值时保留并标清日期。
5. 修改 `source-samples/` 中的原始导出仍受仓库只读规则约束。
