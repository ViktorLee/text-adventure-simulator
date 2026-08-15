# Voyage 原始样本

本目录只保存仓库实际存在的 Owner-provided Voyage 导出，作为只读 provenance。文件不是 TAS runtime 世界包，也不表示 TAS 采用 Voyage schema。当前 behavior conclusion 由多来源 research corpus 与 live Wiki共同支持，不由任何单一 save 主导。

## Repo-local files

| 文件 | 范围 | 当前角色 |
| --- | --- | --- |
| `voyage-v35-overboard-Senna-reference.json` | Alpha observed，Senna / Overboard / ticks 0–6 | 完整 Alpha corpus 中的一条重要 combat/autonomy trace |
| `Larion Initial State - Tick 1.json` | Alpha observed，Larion early state | 历史 initial-state / field provenance |
| `V35 Default.json` | 旧 default authored export | historical comparison；不用于 current default behavior conclusion |
| `Default World -20260722.json` | 2026-07-22 old default | superseded/historical；不用于 current behavior conclusion |
| `Official World - Larion - 20260810.json` | Custom authored，Larion 2026-08-10 | historical Larion comparison；current research sample 是 2026-08-15，repo 未保存该 raw file |
| `DND DE - 20260722.json` | Custom authored / older | generator/template-heavy world example |
| `金庸群侠 - 20260801.json` | Custom authored | localized custom authoring example |

Repo-local JSON 均需保持原始内容。`V35 Default.json` 与 `Default World -20260722.json` 的历史职责有重叠；本轮不删除，因为 raw source 删除需单独确认全部消费者与历史价值。

## Current research sources not stored here

2026-08-16 research 使用、但本仓库当前没有 raw copy 的来源包括：

- `Default Alpha World Pack - 20260816.json`
- `Default Beta World Pack - 20260816.json`
- `Official World - Larion - 20260815 - 2 warnings.json`
- Tavio、Magnus、Cyran、Sarva 等 Alpha saves/snapshots
- Dominion、OverLord、DC x Marvel 等 custom worlds

不得从研究报告重建这些 JSON，也不得声称它们位于 `source-samples/`。它们的 source title、snapshot date、hash、历史 `file_id` / mounted path 与限制保存在 [`2026-08-16 source manifest`](../research-snapshots/2026-08-16/VOYAGE_RESEARCH_SOURCE_MANIFEST_20260816.json)。

两份 current Alpha/Beta default 在研究时 byte-identical，仍保留独立 provenance。旧 default 与 2026-08-10 Larion 只服务历史对照；current Beta 文档事实需在任务当时重新查询 live Wiki。

## 使用边界

1. Alpha observed 结论先查 dated research 的完整 corpus，再按需要核对 repo-local raw sample。
2. Custom authored 只证明 authoring capability/pattern，不证明 Engine truth。
3. 原始文件不直接修改；新增、替换或删除前核对 Git 历史、引用与非文档 consumer。
4. Curated conclusion 写在上级 topic docs；逐 Turn trace、matrix 与 Unknown 写在 `research-snapshots/2026-08-16/`。
