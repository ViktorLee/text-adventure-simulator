# 10 — UI Runtime Unification

## 目标

移除 Demo/正式运行时串线，让所有按钮、面板、播放和状态展示只读取 Session v2/Turn Controller。

## 必读

- `docs/engineering/07_UI_STATE_MATRIX.md`
- app/index/styles 和 world-session UI tests

## 允许修改

- `src/app.js`、`src/index.html`、`src/styles.css`
- 可拆分的新 UI 模块
- 静态和 DOM 测试

## 禁止

- 不重做视觉风格
- 不迁移框架
- 不保留两个正式状态源
- 不把未接通设置继续显示为可用

## 实施步骤

1. 删除或隔离 Demo state/action chips。
2. 输入、快捷物品、任务、地图、角色、日志统一 selectors。
3. 逐段播放接入 controller。
4. 结算、turn 和保存状态按事务展示。
5. 会话规则改两项。
6. 修双引号、语言标签和错误态。
7. 将大 app.js 按职责拆分，但控制范围。

## 已登记的 Session 恢复/UI 待办

Milestone A 人工测试已确认以下入口缺口，本任务实施时统一处理：

- 页面刷新后进入主菜单，而非恢复当前 Session 视图。
- 主菜单缺少“继续当前会话”入口。
- localStorage 中已有 Session 时，UI 仍缺少可用的恢复进入路径。

## 必须新增或冻结的测试

- 每个交互入口调用当前 controller。
- 地点四处显示同一 area。
- 任务无固定 Demo ID。
- 未实现控件禁用。
- 长文本/长名基本布局。

## 阶段门禁

全量 tests；UI static/DOM tests；手工 Chromium smoke，记录截图和步骤。

## 阶段出口

代码层没有旧 Demo 状态写入正式会话；主要 UI 状态矩阵可手工通过。

## 建议提交

1. `refactor: remove demo runtime bindings`
2. `refactor: project UI from session selectors`
3. `feat: connect presentation state machine`
4. `fix: normalize dialogue and settings UI`
