# Runtime v2 Milestone A 审查修复报告

## 范围

本轮只关闭 Milestone A 审查发现，未开始 Task 03，也未引入完整 TurnController、StateOp 或 UI 播放器重写。

## 修复结果

- H1：生产提交统一走同步 `persistApplyCandidate()` seam。apply 部分修改后抛错时，先恢复活动 Session 快照，再恢复旧持久化值；任一回滚失败会将 guard 保留为 `blocked`，ownership 不能被 `finally` 释放。
- H2：hydration 改为严格 persist → apply。保存失败时不应用候选、不生成开场，并按 `persist` 阶段显示错误；活动 Session 保持旧状态。
- M1：发布扫描覆盖单层和多层 Windows drive path、UNC path，以及 `/tmp`、`/home`、`/Users` 下的绝对路径。
- M2：按用户决定保留当前私有 Git 历史。公开仓库、邀请协作者或发布源码前必须执行完整历史秘密扫描与隐私复审。
- M3：v1 `gm.revision` 明确迁移到顶层 `session.revision`，禁止恢复 `transactions.revision`。
- M4：事务顺序、apply 部分失败、hydration 保存失败、recoverable/blocked guard、Session 切换和 present 失败由可注入的生产 seam 行为测试覆盖；UI 测试不再用 `app.js` 字符串位置证明事务顺序。
- L1：PR 范围尾随空格已清理。
- L2：两份任务前已有 review memo 仅退出 Git 跟踪，本地文件保留，并由 `.gitignore` 排除。

## 后续 Session 恢复/UI 统一待办

人工测试确认以下问题，登记给 Task 10（UI Runtime Unification）及其 Session 恢复工作处理：

- 页面刷新后固定返回主菜单。
- 主菜单缺少“继续当前会话”入口。
- localStorage 中可能已有 Session，但当前 UI 无法从主菜单恢复进入。

本轮不修改上述 UI 行为。

## 验证

提交前执行并记录：

```text
node --test
node --test tests/runtime-v1-protections.test.js
node --test tests/runtime-v2-contracts.test.js
node --test tests/atomic-guard.test.js
node --test tests/session-runtime.test.js
node --test tests/world-session-ui.test.js
node --test tests/known-failure-harness.test.mjs
node --test tests/release-tree-policy.test.mjs
git diff --check origin/main...HEAD
```

最终验证结果：

- 完整 `node --test`：106/106 通过。
- 聚焦测试：runtime-v1 5/5、runtime-v2-contracts 9/9、atomic-guard 12/12、session-runtime 14/14、world-session-ui 4/4、known-failure 2/2、release-tree-policy 4/4，全部通过。
- Player / Developer 发布包构建、解压回读与隐私扫描通过。
- `git diff --check origin/main...HEAD` 在提交后执行；提交前等价的 `git diff --check origin/main` 已通过。
- 本轮未执行浏览器实测；上节三项来自用户提供的人工测试结果。
