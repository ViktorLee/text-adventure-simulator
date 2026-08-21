# Voyage raw source archive

本目录统一保存仓库实际持有的 Owner-provided Voyage 导出。所有 JSON 使用小写 kebab-case 文件名；文件内容保持原样。它们只承担 provenance 与研究复核，不是 TAS runtime world package，也不自动成为 Engine truth。

## 命名规则

```text
default-{alpha|beta}-world-pack-YYYYMMDD.json
historical-default-<description>.json
custom-world-<world>-YYYYMMDD.json
alpha-save-<story>-<character>-<scope>.json
```

warning count、上传位置和原始显示名属于 provenance metadata，不进入稳定 repo filename。原始 source title 在下表与 dated research manifest 中保留。

## Current defaults

| Repo file | Original source title | Evidence |
| --- | --- | --- |
| [`default-alpha-world-pack-20260816.json`](./default-alpha-world-pack-20260816.json) | `Default Alpha World Pack - 20260816.json` | Alpha default authored |
| [`default-beta-world-pack-20260816.json`](./default-beta-world-pack-20260816.json) | `Default Beta World Pack - 20260816.json` | Beta default authored |

两份文件 byte-identical，SHA-256 均为 `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a`；provenance 继续分开。

## Alpha observed saves

| Repo file | Session scope | Original source title |
| --- | --- | --- |
| [`alpha-save-first-blood-magnus-ticks-0-9.json`](./alpha-save-first-blood-magnus-ticks-0-9.json) | Magnus / First Blood / ticks 0–9 | `Voyage-alpha-v35-FirstBlood-Magnus-reference.json` |
| [`alpha-save-homecoming-tavio-copperstone-turn-0.json`](./alpha-save-homecoming-tavio-copperstone-turn-0.json) | Tavio / Homecoming / Copperstone / turn 0 | `voyage-v35-homecoming-tavio-copperstone-turn0-reference.json` |
| [`alpha-save-homecoming-tavio-ronansay-ticks-0-3.json`](./alpha-save-homecoming-tavio-ronansay-ticks-0-3.json) | Tavio / Homecoming / Ronansay / ticks 0–3 | `voyage-v35-homecoming-tavio-ronansay-village-turn0-reference.json` |
| [`alpha-save-overboard-cyran-ticks-0-4.json`](./alpha-save-overboard-cyran-ticks-0-4.json) | Cyran / Overboard / ticks 0–4 | `voyage-v35-overboard-cyran-reference.json` |
| [`alpha-save-overboard-senna-ticks-0-6.json`](./alpha-save-overboard-senna-ticks-0-6.json) | Senna / Overboard / ticks 0–6 | `voyage-v35-overboard-Senna-reference.json` |
| [`alpha-save-larion-initial-tick-1.json`](./alpha-save-larion-initial-tick-1.json) | Larion initial state / tick 1 | `Larion Initial State - Tick 1.json` |

Sarva / Overboard / tick 0 CreateCharacter snapshot 的 source unavailable，仓库没有对应 raw file；current evidence policy 明确排除它，不计数、不引用，也不依赖旧 observation。仓库不创建 placeholder 或重建内容；旧版本只通过 Git history 追溯。Magnus duplicate/supporting copy 不算独立 session，也不重复归档。`alpha-save-larion-initial-tick-1.json` 继续作为 raw archive 保留，本任务不把它加入 2026-08-16 的五-source dated research corpus。

## Custom authored worlds

| Repo file | Original source title | Role |
| --- | --- | --- |
| [`custom-world-larion-20260822.json`](./custom-world-larion-20260822.json) | `Official World - Larion - 20260822.json` | current acceptance Larion source |
| [`custom-world-dc-x-marvel-20260822.json`](./custom-world-dc-x-marvel-20260822.json) | `DC x Marvel - 20260822 - 14 JSON warnings.json` | current acceptance large compatibility / mechanics source |
| [`custom-world-larion-20260815.json`](./custom-world-larion-20260815.json) | `Official World - Larion - 20260815 - 2 warnings.json` | historical Larion comparison |
| [`custom-world-larion-20260810.json`](./custom-world-larion-20260810.json) | `Official World - Larion - 20260810.json` | historical Larion comparison / existing test fixture |
| [`custom-world-dominion-20260815.json`](./custom-world-dominion-20260815.json) | `Dominion Become the God they Remember - 20260815.json` | Custom authored |
| [`custom-world-overlord-20260815.json`](./custom-world-overlord-20260815.json) | `OverLord - 20260815 - 40 warnings.json` | Custom authored |
| [`custom-world-dc-x-marvel-20260815.json`](./custom-world-dc-x-marvel-20260815.json) | `DC x Marvel - 20260815.json` | historical DC x Marvel comparison |
| [`custom-world-dnd-de-20260722.json`](./custom-world-dnd-de-20260722.json) | `DND DE - 20260722.json` | older generator/template-heavy example |
| [`custom-world-jinyong-qunxia-20260801.json`](./custom-world-jinyong-qunxia-20260801.json) | `金庸群侠 - 20260801.json` | localized custom authoring example |

Custom authored 只证明 authoring capability/pattern，不证明 Voyage Engine runtime behavior。

当前 acceptance 中新增的两份来源分别为 `aaafa273b29f519e8710f989131b51f066bcfb19c8171504ddc3f9a575d7fd27`（Larion）与 `45768a42d3cd8074ccbfe84be358864c11a02d8f3394aeb4cb698e91fcb99386`（DC x Marvel）。旧的 20260815 文件保留为历史比较，引用它们的 dated research snapshot 不改写。

## Historical defaults

| Repo file | Original source title | Role |
| --- | --- | --- |
| [`historical-default-v35-export.json`](./historical-default-v35-export.json) | `V35 Default.json` | historical comparison / existing AI-task test fixture |
| [`historical-default-world-20260722.json`](./historical-default-world-20260722.json) | `Default World -20260722.json` | superseded old default |

两份 historical default 内容与 hash 不同。它们不参与 current behavior conclusion；保留用于历史差异和现有测试复核。

## Research linkage

- Curated conclusions：[`../README.md`](../README.md)
- Dated research entry：[`../research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md`](../research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md)
- Source manifest：[`../research-snapshots/2026-08-16/VOYAGE_RESEARCH_SOURCE_MANIFEST_20260816.json`](../research-snapshots/2026-08-16/VOYAGE_RESEARCH_SOURCE_MANIFEST_20260816.json)

研究快照中的 historical mounted paths / file IDs 只记录当时采集环境；本页的 repo paths 才是当前 Git locator。新增、替换、移动或删除 raw source 前，必须核对 hash、引用与非文档消费者。
