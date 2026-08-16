# Voyage evidence policy

本页是仓库唯一的 Voyage evidence taxonomy 与冲突处理规则。详细来源清单见 [`2026-08-16 research manifest`](./research-snapshots/2026-08-16/VOYAGE_RESEARCH_SOURCE_MANIFEST_20260816.json)。

## Taxonomy

| Label | 证明什么 | 不能证明什么 |
| --- | --- | --- |
| Beta documented | task time 的 live Wiki/API 所描述的当前 Beta schema、字段或机制 | 历史 Alpha 行为、私有 backend 实现 |
| Beta default authored | 2026-08-16 Beta default pack 写入了什么行为指导 | engine 一定如何执行、Alpha/Beta runtime 相同 |
| Alpha default authored | 2026-08-16 Alpha default pack 写入了什么行为指导 | private Alpha engine 的全部行为 |
| Alpha observed | 有可复核 source、且已实际纳入研究的 Alpha saves/snapshots 所导出的 action、state、story、memory 与结果 | source-unavailable artifact、未研究的 repo raw file、未覆盖边界、Beta 行为、普遍公式 |
| Custom authored | 自定义世界包的 authoring surface 与真实使用模式 | Engine truth 或 TAS roadmap |
| Inference | 多个来源共同支持的结构性解释 | confirmed private implementation |
| Unknown | 材料仍无法建立的机制 | 任何可凭风格补出的答案 |

Alpha/Beta default 研究源 byte-identical 时，两条 authored provenance 仍分开。Alpha observed 以完整研究 corpus 为范围；Senna 只是其中一条重要 trace。

## 冲突顺序

1. 当前 Beta 问题：task-time live Wiki/API 优先于 dated Beta-documented snapshot。
2. Alpha runtime 问题：direct Alpha observed 优先于 Beta docs 与 authored guidance。
3. authored capability 问题：对应 default/custom package 证明可表达内容；不能升级为 runtime guarantee。
4. 多来源支持但没有直接闭环时标为 Inference。
5. 证据不足或来源冲突无法解释时标为 Unknown，并保留冲突。

Owner 与 `docs/tas/` 对 TAS 产品语义拥有 Authority；Voyage evidence 只回答外部产品如何记录或表现行为。

## Freshness

- 任何 current Beta claim 都记录查询日期和具体 live page/API。
- 2.35.0 是 2026-08-16 的观察值；未来读取必须重新核验。
- local/cached Wiki、旧 HTML、旧 V35 reference 只可作为历史资料。
- 新 Beta 文档不反向改写 Alpha authored/observed evidence。
- live source 有变化时，更新 curated topic doc，并让 dated snapshot 保持原始日期语义。

## 2026-08-16 evidence snapshot

2026-08-17 provenance correction 后，dated research pack 的 active Alpha observed corpus 是 5 个独立 source：Tavio/Copperstone、Tavio/Ronansay、Senna、Cyran、Magnus。Sarva historical snapshot 因 source unavailable 被排除，不能计数、引用或支持结论。Cyran 有 repo-local raw source，可按 manifest 的 `repo_path` 与 hash 直接复核。仓库中的其他 Alpha raw export 不会仅因存在就自动加入这套 dated corpus。

完整 trace 见 [`VOYAGE_ALPHA_SAVE_TRACE_REPORT_20260816.md`](./research-snapshots/2026-08-16/VOYAGE_ALPHA_SAVE_TRACE_REPORT_20260816.md)，行为矩阵见 [`VOYAGE_BEHAVIOR_MATRIX_20260816.json`](./research-snapshots/2026-08-16/VOYAGE_BEHAVIOR_MATRIX_20260816.json)。仓库未保存的 raw file 只能通过 snapshot 中的 title/date/hash 或历史 locator 追溯，不能写成 repo-local raw sample。

## Canonical high-confidence claims

- **Alpha/Beta default authored**：Narrator 接收上游 Combat Results 并表现，不自行裁定 hit/miss/damage/status。
- **Alpha/Beta default authored + Alpha observed**：NPC Intent 是未 evaluated、resolved、narrated 的 proposal；后续进入 shared resolution。
- **Alpha observed**：玩家只说话或做非战斗行动时，NPC 仍可正式攻击并写入资源/state。
- **Alpha observed**：同一输入可拆为多个动作；失败或 impossible attempt 仍可付出 cost。
- **Beta documented**：Trigger 的 action/action-text 条件属于 Planning phase，其他条件属于 State phase。
- **Beta documented + Alpha observed**：Narrative Event 跨 Turn 保持 active/stopped/completed 状态并在完成时应用 effects。
- **Inference**：最受支持的总体责任链为 proposal → resolution → rendering → persistence。

## Unknown register

完整清单见 [`VOYAGE_OPEN_UNKNOWNS_20260816.md`](./research-snapshots/2026-08-16/VOYAGE_OPEN_UNKNOWNS_20260816.md)。至少持续保留：private backend source、exact Alpha `baseDamage`、完整 simultaneous conflict ordering、隐藏 model-call/retry orchestration、完整 memory ranking/retention、Alpha/Beta numeric parity、dynamic NPC dedupe、Alpha death/revival edge cases。

旧 U/L1/L2/L3/L4 体系已停止用于 current reference。旧直接观察和状态读取统一进入带版本范围的 Alpha observed；公开 Beta 文档统一进入 task-time Beta documented；Owner 决定回归 TAS Authority 文件，不与外部 evidence label 混写。
