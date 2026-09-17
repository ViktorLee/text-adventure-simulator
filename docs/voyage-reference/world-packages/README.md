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
| `custom-world-dnd-de-20260917.json` | `Dungeons and Dragons - Definitive Edition - 20260917.json` | V36 generator/template-heavy reference; three unresolved map paths are retained as non-blocking warnings |
| `custom-world-jinyong-qunxia-20260801.json` | `金庸群侠 - 20260801.json` | localized authoring reference |

Default Alpha 与 Beta 两份文件 byte-identical，SHA-256 均为 `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a`；它们代表两个不同的逻辑世界来源，provenance 分开保留。

当前验收入口及 SHA-256 由 [`../../tas/TAS_ACCEPTANCE_CORPUS.json`](../../tas/TAS_ACCEPTANCE_CORPUS.json) 固定。Custom authored world 证明 authoring capability/pattern，不单独证明 Voyage Engine runtime behavior。

DND DE 2026-09-17 为当前 V36 参考导出，SHA-256：`5d06e678664ea7f83035a7bf483a401214883c9189e2b5a1b8268c97ae607707`。隔离导入可完成并挂载：三条未解析区域路径（两条指向 Maerimydra / Shattered Gates，一条指向 The Wall of the Faithless / The Gate of the Faithless）记录为非阻断 warning；受影响出口在运行时跳过，其他内容保持可玩。原始 JSON 未修写，当前仍不加入六项可运行验收输入清单。
