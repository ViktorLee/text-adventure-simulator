# 世界包兼容性与进度迁移

## 给开发者

| 资料 | 入口 | 约定 |
| --- | --- | --- |
| 组件定义 | [适配器](../../scripts/external/definition.mjs) | 去除游戏房间、聊天、队伍状态、向量等数据后保留世界定义。实体原 ID 和组件名写入索引。按字段解析引用，保留正文。未知组件可留待重新转换 |
| 编译与报告 | [导入](../../scripts/import-external-world.mjs) · [编译](../../scripts/external/world-ir-compiler.mjs) · [覆盖统计](../../scripts/external/coverage.mjs) | 每次转换生成报告。开局可载入、规则编译成功和实玩正确分开评价 |
| 规则 | [规则翻译](../../scripts/external/rules.mjs) → [触发器](../../src/runtime/trigger-runtime.js) → [组件操作](../../src/runtime/world-components.js) → [正式提交](../../src/runtime/state-reducer.js) | 触发器、事件和任务完成效果走同一批操作。先筛选已接受任务、地点与数值，再请求语义判断。单人模式下 allPlayers 与满足条件的玩家都指当前玩家 |
| 版本 | [版本库](../../scripts/world-versions.mjs) · [资料库](../../scripts/library-manager.mjs) | 新包验证后切换，保留本地 overrides、translations、presentation。世界详情、校验、读档和 DM 使用同一版本身份 |
| 检查 | `node --test tests/external-upgrade.test.mjs` | 组件兼容、动态特质、事件与物品、旧世界读取、独立副本及缺失地点 |

### 发现一个新字段怎么办

1. 先看 `reports/external-coverage.json` 的 unknownComponents、conditions、effects 和 issues。每个停用条目记录首个阻断原因。详细来源见 `reports/compatibility-report.json`。
2. 在线包的 `provenance/world-definition.json` 保存经过筛选的世界定义，`indexes/external-identities.json` 对照来源 ID 与导出键。普通 JSON 继续用 provenance 下按节存放的来源。报告的无损重组范围为转换后的导出结构，不能保证服务端所有运行状态都被复制。
3. 用最小合成样本说明玩法后果。能精确判定的条件在本地处理，新增效果接进提交和读档，必要时加结算显示。未知脚本原文留档。只转换整段符合简单赋值、或任务状态判断与对应任务操作的脚本。后者要求判断和操作指向同一任务，提供后仍由玩家接受，只有进行中的任务可以完成。绝不直接执行作者代码。
4. 同一世界更新时比较覆盖变化、当前进度引用与汉化来源。新增模块检查浏览器加载次序和发行白名单。发布只取 Git 索引中的显式路径。

### 兼容范围

- 保留 TAS 自己的角色、物品、存档和事务结构。组件按需进入正式状态，运行中不会把整个外部世界塞进每个存档。
- 支持特质增删与常见属性、技能、资源、能力联动。创建角色的初始装备不在动态加特质时重新发放。特质不回放旧升级过程。
- 任务和队伍下一步作为 DM 的指导，不替玩家接受任务。已知人物只给出身份线索。NPC 放置依赖可判定的实例与位置，避免复制同名角色、移动正式队友或复活死者。
- 未识别的脚本、部分原生正则条件、关系、跨阶段效果和多人行为仍有缺口。任务及事件可部分支持，报告列出未转换的后果。测试通过仅代表对应样本和路径。
