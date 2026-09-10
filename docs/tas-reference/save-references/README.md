# TAS 存档参考

2026-09-10 按 Owner 要求归档。每份文件为本地 `saves/<sessionId>/state/game-state.json` 的逐字节副本，保留 Session ID 命名；原运行存档继续留在原位。

| 代号／文件 | 场景与范围 | 模型／推理 | 主要用途 |
| --- | --- | --- | --- |
| [TAS-L / session-0570d9fb-eac8-40a5-afae-1313bc36f2c5.json](session-0570d9fb-eac8-40a5-afae-1313bc36f2c5.json) | Cyran / Overboard / T0–T2 | gemini-3.8-flash / low | 核对开场 NPC、裁定与正文一致性、行动装备、拾取及 provider 耗时 |
| [TAS-H / session-ad6f6a27-3be3-4376-955b-cb79092cd86d.json](session-ad6f6a27-3be3-4376-955b-cb79092cd86d.json) | Cyran / Overboard / T0–T3 | gemini-3.8-flash / high | 对照高推理样本的攻击裁定、正式伤害、正文表现与 provider 耗时 |

SHA-256：

- TAS-L：`818271f24083b1e6e4400f634d3a819a58d92988966dbe1d2076fb371edbe8c0`
- TAS-H：`207ec6e7c9f941aad003fd3bcb566c93f0086460f41265c672e5471e9442293e`

这两份只作为实机观察和问题复核证据，与 Voyage 参考目录分开保存。世界 hash 和行动输入不同，不能当作严格控制变量的 low/high 性能实验；provider 耗时也不等于整回合耗时。分析和复测判据见 [Repair Plan 实机验证记录](../../tas/TAS_REPAIR_HANDS_ON_VALIDATION_20260910.md)。
