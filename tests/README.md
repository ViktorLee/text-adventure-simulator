# 按改动选检查

在仓库根目录用 `node --test tests/文件名`，浏览器用 `npx playwright test tests/e2e/文件名 -g "场景"`。按行为选择最小组合。真实生成会产生费用，模拟模型通过只说明数据流可用。

| 改动 | 从这里选 |
| --- | --- |
| 世界来源与导入 | [导入](external-world-importer.test.mjs)、[编译](world-ir-compiler.test.mjs)、[资料库](library-manager.test.mjs)、[规则与跨版本续玩](external-upgrade.test.mjs) |
| 任务、触发与事件 | [阶段](world-progression-trigger-phases.test.js)、[任务](world-progression-quest.test.js)、[事件](world-progression-event.test.js)、[正式写入](state-reducer.test.js) |
| 叙事、保存与恢复 | [DM 集成](dm-gm-integration.test.mjs)、[记忆](history-runtime.test.mjs)、[历史持久化](history-persistence-integration.test.mjs) |
| 手调界面 | [开局](e2e/new-game-preparation.spec.mjs)、[切换世界](e2e/world-setup-race.spec.mjs)、[游戏交互](e2e/runtime.spec.mjs) |
| 发布 | [发行白名单](release-build.test.mjs) |

[体验决定](../docs/tas/DECISIONS.md) 可查历史预期。先分清实现回退、旧断言和正式设计变更，再调整对应测试。
