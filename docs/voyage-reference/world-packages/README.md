# Voyage 当前世界包

本目录保存仓库当前用于开发、验收与行为复核的 Voyage 世界导出。每个逻辑世界只保留一个最新版本；替换后的旧版移入 [`../archived-world-packages/`](../archived-world-packages/README.md)。JSON 内容保持原样，稳定仓库文件名使用小写 kebab-case。

| Repo file | Original source title | Role |
| --- | --- | --- |
| `official-world-larion-20260910.json` | `Official World - Larion - 20260910.json` | Larion 当前主验收世界 |
| `default-alpha-world-pack-20260816.json` | `Default Alpha World Pack - 20260816.json` | Alpha default authored |
| `default-beta-world-pack-20260816.json` | `Default Beta World Pack - 20260816.json` | Beta default authored |
| `custom-world-dominion-20260815.json` | `Dominion Become the God they Remember - 20260815.json` | structure-diverse authored world |
| `custom-world-overlord-20260815.json` | `OverLord - 20260815 - 40 warnings.json` | warning-heavy authored world |
| `custom-world-dc-x-marvel-20260822.json` | `DC x Marvel - 20260822 - 14 JSON warnings.json` | large authored world reference |
| `custom-world-dnd-de-20260722.json` | `DND DE - 20260722.json` | generator/template-heavy reference |
| `custom-world-jinyong-qunxia-20260801.json` | `金庸群侠 - 20260801.json` | localized authoring reference |

Default Alpha 与 Beta 两份文件 byte-identical，SHA-256 均为 `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a`；它们代表两个不同的逻辑世界来源，provenance 分开保留。

当前验收入口及 SHA-256 由 [`../../tas/TAS_ACCEPTANCE_CORPUS.json`](../../tas/TAS_ACCEPTANCE_CORPUS.json) 固定。Custom authored world 证明 authoring capability/pattern，不单独证明 Voyage Engine runtime behavior。
