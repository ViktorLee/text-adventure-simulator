# Voyage V35 原始样本

本目录保存用户提供的 Voyage 逆向研究输入。文件保持原始内容，不作为 Text Adventure Simulator 的运行时世界包，也不代表本项目采用 Voyage 的数据结构。

## 当前主要参考

`voyage-v35-overboard-Senna-reference.json` 是当前主要参考文件。它是 Owner 提供的完整 V35 overboard / Senna 状态导出，`heroesVersion` 为 `35`、`engineState.ticks` 为 `6`，文件 SHA-256 为 `8483a6ff2007dc5fdf0477d1dd4bd9db80099219b5060dcc1cd998c956952092`。后续涉及 Voyage V35 结构、角色状态、回合状态或画像字段的参考判断，优先以此文件为准；其余样本继续保留为历史对照。

| 文件 | 内容 | 原始来源 |
| --- | --- | --- |
| `voyage-v35-overboard-Senna-reference.json` | **当前主要参考**：Voyage V35 overboard / Senna 完整状态导出，`engineState.ticks = 6` | Owner 于 2026-08-05 提供的本地 JSON |
| `V35 Default.json` | Voyage V35 默认世界导出 | 用户提供的本地导出 |
| `Official World - Larion - 20260810.json` | **当前 Larion 官方世界参考**：2026-08-10 导出，`heroesVersion` 为 `35` | 用户于 2026-08-10 提供的本地导出 |
| `Larion Initial State - Tick 1.json` | Larion 新会话在 `tick 1` 的完整状态 | Codex 附件 `70856ef5-0543-48ee-8578-d0a790f91b17/pasted-text.txt` |

所有文件均已验证为合法 JSON，`heroesVersion` 均为 `35`。当前 Larion 官方世界参考为 `Official World - Larion - 20260810.json`；旧的 Larion 官方世界导出已清理。当前主要参考的 `engineState.ticks` 为 `6`，旧初始状态样本的 `engineState.ticks` 为 `1`。

`Official World - Larion - 20260810.json` 是 Larion 官方世界参考来源。现有本地目录 `worlds/larion/` 按仓库规则不受 Git 跟踪；转换后的世界包保留完整来源分片，并提供规范化实体、检索索引、覆盖层和验证报告。

研究结论继续写入上级目录的专题文档。修改或替换原始样本时，应同时记录观察日期、Voyage 版本和样本来源，避免无声覆盖。
