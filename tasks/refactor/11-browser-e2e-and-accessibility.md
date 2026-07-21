# 11 — Browser E2E and Accessibility

## 目标

建立正式 Chromium 自动化测试，覆盖页面状态、失败恢复、键盘和布局，不再靠正则确认 UI。

## 必读

- UI state matrix
- acceptance scenarios with UI
- current local service

## 允许修改

- dev-only package metadata/dependencies
- `tests/e2e/`
- fake Narrator endpoints/fixtures
- accessibility fixes

## 禁止

- 不把测试依赖打进 Player bundle
- 不用 sleep 代替稳定事件等待
- 不只截图不断言状态

## 实施步骤

1. 引入固定版本 Playwright 或等价工具。
2. 启动/停止本地服务 fixture。
3. fake Narrator 可编排成功、无效 JSON、超时、save fail。
4. 覆盖 A01/A03/A04/A05/A08/A09/A11。
5. 1280×720、1920×1080、2560×1440 和 1024px smoke。
6. Modal focus、键盘提交、aria-live。

## 必须新增或冻结的测试

- 重复提交一个请求。
- 失败不增加 turn。
- 保存失败恢复。
- 抽屉切换和地图位置。
- 禁止横向页面溢出。
- 基本无严重 axe/可访问性错误（若使用工具）。

## 阶段门禁

`node --test` + `npx playwright test`；CI/本地至少 Chromium。

## 阶段出口

关键 UI 行为有真实浏览器证据；用户不再需要手工发现最基础串线。

## 建议提交

1. `test: add deterministic browser harness`
2. `test: cover atomic turn UI flows`
3. `fix: address e2e accessibility findings`
