# Voyage 存档参考

本目录保存 Owner 提供的只读 Voyage 存档导出，只承担 observed evidence 与研究复核，不作为 TAS runtime save。

| Repo file | Session scope |
| --- | --- |
| `alpha-save-first-blood-magnus-ticks-0-9.json` | Magnus / First Blood / ticks 0–9 |
| `alpha-save-homecoming-tavio-copperstone-turn-0.json` | Tavio / Homecoming / Copperstone / turn 0 |
| `alpha-save-homecoming-tavio-ronansay-ticks-0-3.json` | Tavio / Homecoming / Ronansay / ticks 0–3 |
| `alpha-save-overboard-cyran-ticks-0-4.json` | Cyran / Overboard / ticks 0–4 |
| `alpha-save-overboard-senna-ticks-0-6.json` | Senna / Overboard / ticks 0–6 |
| `alpha-save-larion-initial-tick-1.json` | Larion initial state / tick 1 |

Sarva / Overboard / tick 0 source unavailable，current evidence 明确排除。Magnus supporting duplicate 不重复归档。Larion initial tick 继续作为 raw archive，不计入 2026-08-16 的五-source dated research corpus。

研究入口见 [`../research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md`](../research-snapshots/2026-08-16/VOYAGE_RESEARCH_README_20260816.md)。

## 2026-09-10 Owner 补充样本

以下两个独立样本沿用 `alpha-save-<story-start>-<character>-ticks-<range>.json` 命名；Magnus 的新样本增加 `custom-character` 标识，与既有同名角色、同回合范围的旧样本区分。它们不改写 2026-08-16 dated research corpus。

| Repo file | Session scope | Desktop source | SHA-256 |
| --- | --- | --- | --- |
| [alpha-save-overboard-cyran-ticks-0-3.json](./alpha-save-overboard-cyran-ticks-0-3.json) | Cyran / Overboard / ticks 0–3 / heroesVersion 36 | `alpha-save-overboard-cyran.txt` | `961418ab76be5ce8d98171d591e1f4d4a1076f8759fa8c4a254044a823d0d302` |
| [alpha-save-first-blood-magnus-custom-character-ticks-0-9.json](./alpha-save-first-blood-magnus-custom-character-ticks-0-9.json) | Magnus / First Blood / custom character / ticks 0–9 / heroesVersion 36 | `alpha-save-firstblood-customchar.txt` | `595536e8050683869e60a174bb841bfbf34c0cb597facf573a63e683ef35c787` |

- 两份桌面源文件本身已是有效的缩进 JSON；归档仅规范文件名与扩展名，内容逐字节保留，SHA-256 与桌面源文件一致。
- Owner 明确说明 Magnus 样本曾通过 Voyage 内部沟通工具直接修改角色面板；导出含 `stateEdited: true`，没有完整修改过程。角色属性、能力、装备及相关数值不能直接视为未经干预的自然运行结果。
- 日志首尾时间跨度不能作为生成耗时：等待玩家操作、阅读和后台更新等阶段可能混入其中。两份导出未提供足以建立生成计时边界的请求开始、首句到达与全文完成记录，不据此作生成速度的数值比较。
