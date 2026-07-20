# Runtime v2 冻结夹具

这些文件表达业务预期，不是当前 v1 Session 的完整替代实现。任务 00 将它们接入真实测试；任务 02/03 后逐步改为符合正式 Schema 的完整样本。

禁止为了让旧实现通过而改弱 `expected`。若规格决定变化，必须更新决策日志和对应验收场景。

CompatibilityReport 正反例：`compatibility-report-playable-valid.json` 必须通过确定性门禁；`compatibility-report-playable-blocked.json` 必须以 status mismatch/blocking 条件被拒绝。

`contracts/` 保存 Task 02 stable-core 的合法、非法和 unknown-property 夹具。它们同时经过浏览器/Node 共用验证器与对应 stable-core Schema 路径验证；provisional/experimental 字段不因这些夹具获得 stable-core 身份。
