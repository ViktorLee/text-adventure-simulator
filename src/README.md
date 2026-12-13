# 浏览器与回合

[项目入口](../README.md) · [已定体验](../docs/tas/DECISIONS.md) · [服务端](../scripts/README.md)

| 用户动作 | 主要入口 | 状态归属 |
| --- | --- | --- |
| 打开资料库、准备角色、读档 | [index.html](index.html)、[app.js](app.js)、[styles.css](styles.css) | 页面选择、编辑草稿和请求状态留在界面。世界与存档通过本地服务读取 |
| 发送行动 | [gm-runtime.js](gm-runtime.js)、[DM](runtime/dm-runtime.js)、[回合控制](runtime/turn-controller.js) | 取得事实与行动结果，生成待提交回合 |
| 世界规则生效 | [触发器](runtime/trigger-runtime.js)、[任务](runtime/quest-lifecycle.js)、[物品](runtime/object-runtime.js) | 明确状态操作，再由 [校验](runtime/state-ops.js) 和 [提交](runtime/state-reducer.js) 更新候选会话 |
| 生成、接话、重写 | [上下文](runtime/context-builder.js)、[历史](runtime/history-runtime.js)、[提示](runtime/narrative-prompt-compiler.js) | 近期原文、出处与记忆分开。正式结果先于写作推断 |
| 显示变化 | [界面投影](runtime/ui-selectors.js)、[结算](runtime/settlement-projector.js)、[显示译文](runtime/display-localization.js) | 投影供显示，正式数据在 [Session v2](runtime/session-v2.js) |

`runtime/` 同时供浏览器和 Node 使用。新增依赖时检查 HTML 加载次序与 Node 入口。端到端检查在 [tests/e2e](../tests/e2e/)。
