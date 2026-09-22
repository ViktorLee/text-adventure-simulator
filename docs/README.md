# Documentation Index

本索引只负责导航。Owner 最新确认、实时 Git、真实调用链和测试证据拥有最高优先级。

## 一分钟启动

仓库任务以根 `AGENTS.md` 路由；项目背景可读 `README.md`，下面的 active authority 按任务选读。涉及验收输入时补读 acceptance manifest；`docs/specs/` 按专题选择，`docs/archive/` 只作历史追溯。

## TAS active authority

| 路径 | 用途 |
| --- | --- |
| [`tas/README.md`](./tas/README.md) | TAS 文档入口与读取路由 |
| [`tas/TAS_CURRENT_STATE.md`](./tas/TAS_CURRENT_STATE.md) | 当前阶段、基线、验收状态和下一步 |
| [`tas/TAS_ROADMAP_AND_DEFERRED.md`](./tas/TAS_ROADMAP_AND_DEFERRED.md) | NOW、NEXT 与延期设计 |
| [`tas/TAS_PRODUCT_CONSTITUTION.md`](./tas/TAS_PRODUCT_CONSTITUTION.md) | 长期产品语义、Authority 与不变量 |
| [`tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`](./tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md) | 协作、Git、测试、浏览器与发布规则 |
| [`tas/TAS_REPOSITORY_MAP.md`](./tas/TAS_REPOSITORY_MAP.md) | 仓库结构、ownership、调用链与测试族 |
| [`tas/TAS_ACCEPTANCE_CORPUS.json`](./tas/TAS_ACCEPTANCE_CORPUS.json) | 当前验收输入的文件名、存储位置、角色与 SHA-256；仅在验收输入相关任务读取 |

## Active technical specs

| 路径 | 适用任务 |
| --- | --- |
| [`specs/NARRATIVE_STYLE_GUIDE.md`](./specs/NARRATIVE_STYLE_GUIDE.md) | 叙事正文、对白、回合结果与叙事指令 |
| [`specs/TASK_GENERATION_SPEC.md`](./specs/TASK_GENERATION_SPEC.md) | Story、NarrativeEvent、Quest、进展与结算 |
| [`specs/WORLD_PACKAGE_SPEC.md`](./specs/WORLD_PACKAGE_SPEC.md) | 世界包、实体、覆盖层与 External 导入 |
| [`specs/AI_NARRATIVE_TESTING.md`](./specs/AI_NARRATIVE_TESTING.md) | 真实模型叙事烟雾测试 |

## Reference and archive

External 证据位于 [`external-reference/README.md`](./external-reference/README.md)。历史材料从 [`archive/README.md`](./archive/README.md) 进入，历史文件只用于追溯。

目录操作说明继续原位维护：[`../src/assets/README.md`](../src/assets/README.md) 与 [`../saves/README.md`](../saves/README.md)。

TAS 实机存档参考见 [`tas-reference/save-references/README.md`](./tas-reference/save-references/README.md)，用于 Repair Plan 试玩问题复核。
