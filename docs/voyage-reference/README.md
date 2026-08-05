# Voyage V35 行为参考库

本目录记录 Voyage 当前版本的可观察行为及其背后的设计信息，供 Text Adventure Simulator 后续各类产品设计、状态建模和功能优化参考。

## 使用边界

- 目标是理解成熟产品如何组织交互、状态和世界资料。
- Voyage 的功能清单不构成本项目待办；参考价值在于玩家问题、状态职责、交互反馈、系统取舍和故障经验。
- 未来设计新系统时，Codex 应结合本项目目标重新提出方案，可以采用完全不同的界面、数据结构和工作流。
- 项目决定以 Owner 最新确认、`docs/tas/` 和实时代码事实为准；`CHANGELOG.md` 只提供正式发布历史。
- 用户提供的完整原始样本集中归档在 `source-samples/`，当前主要参考为 `voyage-v35-overboard-Senna-reference.json`；文件只作为可追溯研究输入，专题文档继续只摘取支持结论所需的最小字段。房间信息、账号信息和测试角色的私密背景不进入资料库。
- 样本来自单个官方世界和有限回合，不能直接推导所有世界的通用规则。
- Voyage Alpha 会继续变化；涉及具体实现前先核对本库的观察日期和版本。

## 离线知识的完成标准

本库追求“足以支持判断”，不追求离线复制 Voyage。面对一个未来系统时，只要现有资料能帮助 Codex识别玩家目标、状态职责、生命周期、AI 与确定性规则的边界、反馈方式、失败模式、模型差异和待验证问题，就具备设计起点。具体字段、公式、按钮与工作流只在对应任务确实需要时补采。

## 新对话最短路径

新对话处理游戏系统设计或优化时：

1. 先从项目启动清单读取 `docs/tas/README.md`、`docs/tas/TAS_CURRENT_STATE.md`、`docs/tas/TAS_PRODUCT_CONSTITUTION.md` 和 `docs/tas/TAS_ROADMAP_AND_DEFERRED.md` 的相关章节；需要正式发布历史时再读 `CHANGELOG.md`。
2. 再读本页与 `DESIGN_TRANSLATION.md`，理解参考边界和工作方式。
3. 根据任务只读取下表中的相关专题，不为“了解背景”通读整个资料库。
4. 用户已经给出明确方向时直接实施；专题资料用于补全状态、生命周期、反馈、恢复和类似问题。
5. 只有对应专题明确缺少关键证据，且缺口会改变实现方向时，才请求补充信息或重新采集 Voyage。

| 当前任务 | 最小专题组合 |
| --- | --- |
| 回合、行动、流式生成、提交时机 | `BEHAVIOR_MODEL.md` + `STATE_MODEL.md` |
| 地图、地点、移动、探索记录 | `MAP_AND_STATE.md` + `BEHAVIOR_MODEL.md` |
| 任务、战斗、资源和回合结算 | `QUEST_COMBAT_AND_SETTLEMENT.md` + `TEST_SCENARIOS.md` |
| 角色、成长、物品和能力 | `PRODUCT_SYSTEMS.md` + `STATE_MODEL.md`，并先核对覆盖未知项 |
| 日志、记忆、正史和检查点 | `PRODUCT_SYSTEMS.md` + `STATE_MODEL.md` + `TEST_SCENARIOS.md` |
| AI 指令、模型适配和故障恢复 | `AI_PIPELINE_REVERSE_ENGINEERING.md` + `BEHAVIOR_MODEL.md` + `DESIGN_TRANSLATION.md` |
| 剧情、叙事事件与任务的边界 | `AI_PIPELINE_REVERSE_ENGINEERING.md` + `QUEST_COMBAT_AND_SETTLEMENT.md` |
| UI、设置和跨系统产品优化 | `PRODUCT_SYSTEMS.md` + `DESIGN_TRANSLATION.md`，再以当前代码和 `docs/tas/` 为准；`CHANGELOG.md` 只提供正式发布历史 |

资料库在工作中应表现为后台检查表。除非用户要求分析过程，回复不需要逐项复述证据等级和九个设计视角。

## 当前快照

- 浏览器观察日期：2026-07-16
- 导出文件逆向分析日期：2026-07-17
- Voyage 环境：Alpha
- 状态版本：`heroesVersion: 35`
- 样本：V35 默认世界、官方世界 Larion、Larion 新建角色初始状态
- 实测范围：主界面、角色/日志/地图抽屉、快捷行动、设置、Creator Tools、State Editor、移动、任务触发、战斗、冷却与投降回合
- 资料范围：官方 World Creation Wiki 与非官方 V35 World Config JSON Reference

## 覆盖与未知项

| 领域 | 当前可离线使用的知识 | 仍需按任务补采 |
| --- | --- | --- |
| 回合与状态 | 第 0 回合、行动拆分、判定、生成、提交、Turn Data | 取消、失败、重试和存档恢复的实测 |
| 地图与位置 | 四层空间、Area 图、位置投影、软路径冲突 | 跨 Location/Region/Realm 旅行及特殊移动 |
| 任务与世界生成 | 发现、提案、接受、动态地点/NPC 与来源关系 | 完成、失败、领奖和生成内容收尾 |
| 战斗与资源 | 单目标攻防、冷却失败、消耗、恢复、投降 | 多目标、状态效果、逃跑、击倒和死亡 |
| 角色、物品与成长 | 状态分区和数据职责 | 装备、消耗、升级与能力学习的行为实测 |
| 日志、记忆与正史 | Journal 视图、回合证据、摘要与记忆分区 | 长期遗忘、摘要重建、冲突和回滚行为 |
| AI 与指令 | Task 分工、分层提示、触发器/脚本、叙事事件、状态寄存器和职责边界 | 多模型对照、内部调用次数、重试和提示覆盖顺序 |
| 管理、多人和迁移 | 可见入口与配置领域 | 只在相关设计问题出现时补采 |

## 证据等级

| 标记 | 含义 | 使用方式 |
| --- | --- | --- |
| U 用户确认 | 用户明确说明的目标、边界或经验 | 作为本库最高优先级的解释约束 |
| L1 实测 | 浏览器中直接观察到的界面和回合结果 | 可作为当前版本行为基线 |
| L2 状态 | State Editor 与 Turn Data 中直接读取的状态 | 可作为字段和状态转换证据 |
| L3 官方 | 官方 World Creation Wiki 的公开说明 | 用于理解产品定位和创作工作流 |
| L4 社区 | 非官方 V35 Wiki 的结构说明 | 用于补充字段语义，落地前需再验证 |
| 推断 | 根据多个现象归纳的规则 | 必须明确标记，不能当作产品承诺 |

## 文档导航

- [产品系统地图](./PRODUCT_SYSTEMS.md)：游玩、角色、日志、世界、机制、AI、表现与创作者工具。
- [行为模型](./BEHAVIOR_MODEL.md)：回合管线、界面反馈、引擎分工和提交时机。
- [AI 生成管线逆向分析](./AI_PIPELINE_REVERSE_ENGINEERING.md)：从默认包、Larion 世界包和初始状态反推提示分层、阶段职责、触发器与任务边界。
- [任务、战斗与回合结算](./QUEST_COMBAT_AND_SETTLEMENT.md)：任务生成、战斗检定、冷却、资源恢复和结算顺序。
- [状态模型](./STATE_MODEL.md)：V35 顶层分区、静态定义、运行实例、记忆和审计。
- [地图与状态](./MAP_AND_STATE.md)：世界层级、区域图、动态位置状态和实测差异。
- [设计转译](./DESIGN_TRANSLATION.md)：把观察转成设计问题、候选方案和取舍的方法。
- [验证维度](./TEST_SCENARIOS.md)：按具体方案组装验证场景的素材库。
- [证据记录](./EVIDENCE.md)：观察条件、行动文本、资料来源和结论边界。
- [原始样本](./source-samples/README.md)：当前主要 V35 overboard / Senna 完整状态，以及 V35 默认世界、Larion 官方世界与 Larion `tick 1` 初始状态的本地归档。

## 维护规则

1. 新观察写明日期、Voyage 状态版本、世界样本和触发步骤。
2. 事实、资料说明和推断分开记录。
3. 新证据推翻旧结论时，保留原结论并标记失效原因。
4. 只摘取支撑行为判断所需的最小字段，不复制大段专有内容。
5. 本项目采纳某项稳定规则时，写入对应权威规范；形成正式产品发布时，再按项目发布规则记录 `CHANGELOG.md`。本目录只保留参考证据。
6. 每个专题应尽量回答玩家目标、状态来源、回合时机、界面反馈、失败恢复、模型差异和验证方法，而非只罗列 Voyage 功能。
