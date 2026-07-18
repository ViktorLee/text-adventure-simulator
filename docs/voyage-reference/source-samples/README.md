# Voyage V35 原始样本

本目录保存用户于 2026-07-17 提供的三份逆向研究输入。文件保持原始内容，不作为 Text Adventure Simulator 的运行时世界包，也不代表本项目采用 Voyage 的数据结构。

| 文件 | 内容 | 原始来源 |
| --- | --- | --- |
| `V35 Default.json` | Voyage V35 默认世界导出 | `C:\Users\darth\Downloads\V35 Default.json` |
| `Official World - Larion.json` | Voyage 官方 Larion 世界导出 | `C:\Users\darth\Downloads\Official World - Larion.json` |
| `Larion Initial State - Tick 1.json` | Larion 新会话在 `tick 1` 的完整状态 | Codex 附件 `70856ef5-0543-48ee-8578-d0a790f91b17/pasted-text.txt` |

三份文件均已验证为合法 JSON，`heroesVersion` 均为 `35`。初始状态样本的 `engineState.ticks` 为 `1`。

`Official World - Larion.json` 已通过通用转换器生成 [`worlds/larion`](../../../worlds/larion/README.md)。转换后的世界包保留完整来源分片，并提供规范化实体、检索索引、覆盖层和验证报告。

研究结论继续写入上级目录的专题文档。修改或替换原始样本时，应同时记录观察日期、Voyage 版本和样本来源，避免无声覆盖。
