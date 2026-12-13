# Documentation Index

本索引只负责导航。Owner 最新确认、实时 Git、真实调用链和测试证据拥有最高优先级。

## 一分钟启动

1. [体验与决定](tas/DECISIONS.md) 按功能串起选择理由、旧记录和真实检查入口。查老问题从这里开始。
2. [浏览器](../src/README.md) · [服务与导入](../scripts/README.md) · [检查入口](../tests/README.md) 串起代码和数据。
3. [设计评审与实施差异](design/TAS_DESIGN_REVIEW_20261212.md) · [阅读研究原型](design/TAS_DESIGN_REVIEW_20261212.html) · [战斗构思](design/TAS_NARRATIVE_COMBAT_CONCEPT.md) 用于讨论体验。原型不定义正式按钮、布局和文风。

新玩家先看[游玩指南](PLAYING.md)。

文件夹按用途划分。`tas/` 维护现行决定和状态，`specs/` 写专题语义，`design/` 保存构思与阶段实施，`archive/` 留下演变证据，`tas-reference/` 与 `external-reference/` 分别放本项目和外部样本。本机 `review/` 中的旧评议不随仓库分发。

仓库任务以根 `AGENTS.md` 路由；项目背景可读 `README.md`，下面的 active authority 按任务选读。涉及验收输入时补读 acceptance manifest；`docs/specs/` 按专题选择，`docs/archive/` 只作历史追溯。

## TAS active authority

| 路径 | 用途 |
| --- | --- |
| [`tas/README.md`](./tas/README.md) | TAS 文档入口与读取路由 |
| [`tas/TAS_CURRENT_STATE.md`](./tas/TAS_CURRENT_STATE.md) | 当前能力、最新方向、真实缺口与验收边界 |
| [`tas/TAS_ROADMAP_AND_DEFERRED.md`](./tas/TAS_ROADMAP_AND_DEFERRED.md) | NOW、NEXT 与延期设计 |
| [`tas/TAS_PRODUCT_CONSTITUTION.md`](./tas/TAS_PRODUCT_CONSTITUTION.md) | 长期产品语义、Authority 与不变量 |
| [`tas/TAS_REPOSITORY_MAP.md`](./tas/TAS_REPOSITORY_MAP.md) | 仓库结构、ownership、调用链与测试族 |
| [`tas/TAS_ACCEPTANCE_CORPUS.json`](./tas/TAS_ACCEPTANCE_CORPUS.json) | 当前验收输入的文件名、存储位置、角色与 SHA-256；仅在验收输入相关任务读取 |

## 代码设计审查

- [AI DM First 全系统后续实施指南](design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md)：本轮系统覆盖、实施工作包、依赖、迁移与验收场景；领域审查从指南进入，建议不等于实施授权。
- [2026-10-20 全系统代码设计审查与简化建议](archive/TAS_CODE_DESIGN_REVIEW_20261020.md)：资源／战斗定向复现、校验与提交链、前端一致性及简化建议的历史时点记录；后续修复和当前边界见 [Repair 台账](tas/TAS_REPAIR_EXECUTION_PLAN.md)及新指南。

## Design proposals（未实施）

- [叙事冒险方向与回合制战斗构思](design/TAS_NARRATIVE_COMBAT_CONCEPT.md)：Owner 想法、未来期望、战斗流程、引擎候选、接入边界及可打开的交互示意；具体提案不等于当前能力或实施授权。

## Active technical specs

| 路径 | 适用任务 |
| --- | --- |
| [`specs/NARRATIVE_STYLE_GUIDE.md`](./specs/NARRATIVE_STYLE_GUIDE.md) | 叙事正文、对白、回合结果与叙事指令 |
| [`specs/TASK_GENERATION_SPEC.md`](./specs/TASK_GENERATION_SPEC.md) | Story、NarrativeEvent、Quest、进展与结算 |
| [`specs/WORLD_PACKAGE_SPEC.md`](./specs/WORLD_PACKAGE_SPEC.md) | 世界包、实体、覆盖层与外部导入 |
| [`specs/AI_NARRATIVE_TESTING.md`](./specs/AI_NARRATIVE_TESTING.md) | 真实模型叙事烟雾测试 |

## Reference and archive

外部格式参考位于 [`external-reference/README.md`](./external-reference/README.md)。历史材料从 [`archive/README.md`](./archive/README.md) 进入，历史文件只用于追溯。

目录操作说明继续原位维护：[`../src/assets/README.md`](../src/assets/README.md) 与 [`../saves/README.md`](../saves/README.md)。

TAS 实机存档参考见 [`tas-reference/save-references/README.md`](./tas-reference/save-references/README.md)，用于 Repair Plan 试玩问题复核。
